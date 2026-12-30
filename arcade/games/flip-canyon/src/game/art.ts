// The art seam. Every vehicle, wheel, prop and pickup is a Sprite: a frame
// in some image, an anchor and a scale in pixels per metre. The renderer only
// ever draws Sprites, so a drawn atlas (a PNG and a frame list) can replace
// any of these later by implementing `Art` without touching game logic.
//
// For now `ProceduralArt` draws each one in code, once, into canvases at a
// generous resolution: thick friendly shapes, dark outlines, a few colours.

import type { Vehicle } from "../sim/vehicles.ts"
import type { Look, Paint, Palette, WheelSet } from "./theme.ts"

export type Sprite = {
  readonly image: CanvasImageSource
  readonly sx: number
  readonly sy: number
  readonly sw: number
  readonly sh: number
  /** The anchor, in source pixels from the frame's top left. */
  readonly ax: number
  readonly ay: number
  /** Source pixels per metre. */
  readonly ppm: number
}

export type PropKind = "tall" | "small" | "rock" | "sign" | "extra"
export type PickupKind = "spring" | "flag" | "checkpoint" | "checkpoint-on" | "plank" | "seesaw" | "fulcrum"

export interface Art {
  body(vehicle: Vehicle, paint: Paint, decal: string): Sprite
  head(vehicle: Vehicle, paint: Paint, mood: Mood): Sprite
  wheel(vehicle: Vehicle, index: 0 | 1, wheels: WheelSet): Sprite
  prop(look: Look, palette: Palette, kind: PropKind, variant: number): Sprite
  pickup(kind: PickupKind, palette: Palette): Sprite
}

const PPM = 110

/** Draw in metres with y up into a fresh canvas; the anchor is the metre origin. */
function bake(minX: number, minY: number, maxX: number, maxY: number, draw: (ctx: CanvasRenderingContext2D) => void, ppm = PPM): Sprite {
  const pad = 0.12
  const w = Math.ceil((maxX - minX + pad * 2) * ppm)
  const h = Math.ceil((maxY - minY + pad * 2) * ppm)
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("flip canyon needs a 2D canvas")
  ctx.setTransform(ppm, 0, 0, -ppm, (pad - minX) * ppm, (maxY + pad) * ppm)
  ctx.lineJoin = "round"
  ctx.lineCap = "round"
  draw(ctx)
  return { image: canvas, sx: 0, sy: 0, sw: w, sh: h, ax: (pad - minX) * ppm, ay: (maxY + pad) * ppm, ppm }
}

/** A filled, outlined path: the house style. */
function blob(ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, outline: string, width: number, path: () => void): void {
  ctx.beginPath()
  path()
  ctx.closePath()
  ctx.lineWidth = width
  ctx.strokeStyle = outline
  ctx.stroke()
  ctx.fillStyle = fill
  ctx.fill()
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.moveTo(x + r, y)
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

const OUT = "#1f1a2e"
const LINE = 0.085

// ─── Vehicles ────────────────────────────────────────────────────────────────

type Shape = Vehicle["look"]["shape"]

/** The tub's outline per shape: points (x, y) joined by rounded corners. */
export const TUBS: Record<Shape, readonly (readonly [number, number])[]> = {
  scout: [
    [-1.18, -0.16],
    [1.02, -0.2],
    [1.3, 0.02],
    [1.18, 0.26],
    [0.58, 0.34],
    [0.32, 0.3],
    [-0.62, 0.32],
    [-1.18, 0.42],
  ],
  // A round little pod.
  hopper: [
    [-0.8, -0.2],
    [0.74, -0.22],
    [1.08, 0.24],
    [0.86, 0.84],
    [0.1, 1.04],
    [-0.74, 0.92],
    [-1.06, 0.3],
  ],
  // A block on wheels.
  boulder: [
    [-1.34, -0.24],
    [1.3, -0.26],
    [1.42, 0.06],
    [1.38, 0.52],
    [0.66, 0.56],
    [-0.7, 0.56],
    [-1.38, 0.56],
  ],
  // A long low wedge.
  zip: [
    [-1.24, -0.12],
    [1.0, -0.2],
    [1.74, -0.12],
    [0.98, 0.1],
    [0.36, 0.24],
    [-0.6, 0.28],
    [-1.28, 0.24],
  ],
  // High and square, over giant wheels.
  mammoth: [
    [-1.24, -0.06],
    [1.12, -0.08],
    [1.36, 0.2],
    [1.24, 0.6],
    [0.6, 0.66],
    [-0.62, 0.66],
    [-1.28, 0.7],
  ],
  // A rocket: a nose to a point.
  comet: [
    [-1.16, -0.16],
    [0.6, -0.22],
    [1.84, 0.08],
    [0.7, 0.36],
    [-0.2, 0.42],
    [-1.18, 0.36],
  ],
}

type Point = readonly [number, number]
/**
 * How round a corner can be: the curve may use half of each edge beside it. A
 * sharp nose with more than that sends the line out past the other end.
 */
export function roundness(before: Point, at: Point, after: Point, wanted: number): number {
  const [ax, ay] = [before[0] - at[0], before[1] - at[1]]
  const [bx, by] = [after[0] - at[0], after[1] - at[1]]
  const [a, b] = [Math.hypot(ax, ay), Math.hypot(bx, by)]
  const half = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (a * b)))) / 2
  return Math.min(wanted, 0.48 * Math.min(a, b) * Math.tan(half))
}

function roundedPath(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], radius: number): void {
  const n = points.length
  for (let i = 0; i < n; i++) {
    const [px, py] = points[(i + n - 1) % n] as readonly [number, number]
    const [x, y] = points[i] as readonly [number, number]
    const [nx, ny] = points[(i + 1) % n] as readonly [number, number]
    const inX = x + (px - x) * 0.5
    const inY = y + (py - y) * 0.5
    if (i === 0) ctx.moveTo(inX, inY)
    ctx.arcTo(x, y, x + (nx - x) * 0.5, y + (ny - y) * 0.5, roundness([px, py], [x, y], [nx, ny], radius))
  }
}

function drawCage(ctx: CanvasRenderingContext2D, shape: Shape, trim: string): void {
  const tube = (points: readonly (readonly [number, number])[]) => {
    ctx.beginPath()
    const [x0, y0] = points[0] as readonly [number, number]
    ctx.moveTo(x0, y0)
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i] as readonly [number, number]
      const [nx, ny] = points[i + 1] as readonly [number, number]
      ctx.arcTo(x, y, nx, ny, 0.22)
    }
    const [xl, yl] = points[points.length - 1] as readonly [number, number]
    ctx.lineTo(xl, yl)
    ctx.lineWidth = 0.2
    ctx.strokeStyle = OUT
    ctx.stroke()
    ctx.lineWidth = 0.105
    ctx.strokeStyle = trim
    ctx.stroke()
  }
  if (shape === "hopper" || shape === "comet") return
  if (shape === "zip") {
    // A screen in front, and a wing on tall legs behind.
    tube([
      [0.34, 0.2],
      [0.12, 0.72],
      [0.02, 0.74],
    ])
    for (const x of [-1.24, -0.94])
      tube([
        [x + 0.1, 0.22],
        [x, 0.6],
        [x - 0.04, 0.98],
      ])
  } else if (shape === "mammoth") {
    // A rack over the head, with a row of lamps.
    tube([
      [-0.8, 0.6],
      [-0.72, 1.42],
      [0.62, 1.42],
      [0.78, 0.6],
    ])
  } else if (shape === "boulder") {
    // Behind the seat only: the bear needs the room.
    tube([
      [-0.98, 0.5],
      [-0.86, 1.12],
      [-0.5, 1.14],
      [-0.42, 0.5],
    ])
  } else {
    const top = 1.0
    tube([
      [-0.66, 0.3],
      [-0.42, top],
      [0.3, top - 0.06],
      [0.56, 0.32],
    ])
    tube([
      [-0.42, top],
      [-0.86, 0.36],
    ])
  }
}

function drawTub(ctx: CanvasRenderingContext2D, shape: Shape, paint: Paint, decal: string): void {
  const tub = TUBS[shape]
  const grad = ctx.createLinearGradient(0, 0.5, 0, -0.25)
  grad.addColorStop(0, paint.body)
  grad.addColorStop(0.62, paint.body)
  grad.addColorStop(0.64, paint.shade)
  grad.addColorStop(1, paint.shade)
  blob(ctx, grad, OUT, LINE * 2, () => roundedPath(ctx, tub, 0.16))

  ctx.save()
  ctx.beginPath()
  roundedPath(ctx, tub, 0.16)
  ctx.closePath()
  ctx.clip()
  // Pattern paints.
  if (paint.pattern === "stars") {
    ctx.fillStyle = "rgba(255,255,255,0.85)"
    for (const [x, y, r] of [
      [-0.8, 0.2, 0.035],
      [-0.3, 0.05, 0.025],
      [0.2, 0.18, 0.03],
      [0.7, 0.05, 0.022],
      [0.95, 0.2, 0.03],
      [-0.55, -0.05, 0.02],
    ] as const) {
      ctx.beginPath()
      circle(ctx, x, y, r)
      ctx.fill()
    }
  } else if (paint.pattern === "chrome") {
    ctx.fillStyle = "rgba(255,255,255,0.55)"
    ctx.beginPath()
    ctx.moveTo(-0.9, 0.4)
    ctx.lineTo(-0.6, 0.4)
    ctx.lineTo(-1.0, -0.2)
    ctx.lineTo(-1.3, -0.2)
    ctx.closePath()
    ctx.moveTo(0.3, 0.4)
    ctx.lineTo(0.42, 0.4)
    ctx.lineTo(0.02, -0.2)
    ctx.lineTo(-0.1, -0.2)
    ctx.closePath()
    ctx.fill()
  } else if (paint.pattern === "flames") {
    ctx.fillStyle = paint.stripe
    ctx.beginPath()
    ctx.moveTo(1.3, 0.0)
    for (let i = 0; i < 4; i++) {
      const x = 0.7 - i * 0.42
      ctx.quadraticCurveTo(x + 0.1, 0.3, x - 0.25, 0.22 - i * 0.02)
      ctx.quadraticCurveTo(x - 0.05, 0.08, x - 0.12, 0.0)
    }
    ctx.lineTo(-1.2, -0.08)
    ctx.lineTo(1.3, -0.12)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = paint.trim
    ctx.beginPath()
    ctx.moveTo(1.3, -0.04)
    ctx.quadraticCurveTo(0.6, 0.12, 0.3, 0.04)
    ctx.quadraticCurveTo(0.0, 0.1, -0.4, -0.02)
    ctx.lineTo(1.3, -0.12)
    ctx.closePath()
    ctx.fill()
  }
  // The racing stripe.
  if (paint.pattern !== "flames") {
    ctx.fillStyle = paint.stripe
    ctx.fillRect(-1.3, 0.1, 2.8, 0.09)
  }
  // A shine along the top edge.
  ctx.fillStyle = "rgba(255,255,255,0.28)"
  ctx.fillRect(-1.3, 0.3, 2.8, 0.06)
  ctx.restore()

  // Decal on the door.
  if (decal !== "none") drawDecal(ctx, decal, -0.32, 0.12, paint)

  // Bumpers and lights.
  if (shape === "scout" || shape === "mammoth" || shape === "hopper") {
    blob(ctx, paint.trim, OUT, LINE * 1.6, () => {
      ctx.roundRect(shape === "hopper" ? 0.8 : 1.08, shape === "mammoth" ? -0.1 : -0.2, 0.32, 0.2, 0.08)
    })
  }
  blob(ctx, paint.trim, OUT, LINE * 1.6, () => {
    ctx.roundRect(-1.32, -0.18, 0.28, 0.2, 0.08)
  })
  const [lampX, lampY] = { scout: [1.12, 0.14], hopper: [0.86, 0.36], boulder: [1.2, 0.3], zip: [1.14, -0.02], mammoth: [1.14, 0.36], comet: [1.06, 0.1] }[shape] as [number, number]
  blob(ctx, "#fff6b0", OUT, LINE * 1.2, () => circle(ctx, lampX, lampY, 0.085))
  // Exhaust.
  if (shape !== "comet") blob(ctx, "#8d93a6", OUT, LINE * 1.2, () => {
    ctx.roundRect(-1.42, 0.22, 0.3, 0.12, 0.05)
  })

  // What each has that no other has.
  if (shape === "hopper") {
    ctx.lineWidth = 0.05
    ctx.strokeStyle = OUT
    ctx.beginPath()
    ctx.moveTo(-0.8, 0.7)
    ctx.quadraticCurveTo(-1.25, 1.0, -1.12, 1.42)
    ctx.stroke()
    blob(ctx, paint.trim, OUT, LINE * 1.2, () => circle(ctx, -1.12, 1.46, 0.17))
  } else if (shape === "boulder") {
    // A bar in front that nothing gets past, and plates along the side.
    blob(ctx, paint.trim, OUT, LINE * 1.5, () => {
      ctx.roundRect(1.42, -0.3, 0.17, 1.0, 0.07)
    })
    for (const x of [-0.95, -0.28, 0.4]) {
      blob(ctx, paint.shade, OUT, LINE * 1.2, () => {
        ctx.roundRect(x, -0.16, 0.48, 0.2, 0.05)
      })
      ctx.fillStyle = "#cfd3de"
      for (const bx of [x + 0.08, x + 0.4]) {
        ctx.beginPath()
        circle(ctx, bx, -0.06, 0.028)
        ctx.fill()
      }
    }
  } else if (shape === "zip") {
    blob(ctx, paint.trim, OUT, LINE * 1.5, () => {
      ctx.moveTo(-1.72, 1.12)
      ctx.lineTo(-0.78, 0.98)
      ctx.lineTo(-0.78, 0.86)
      ctx.lineTo(-1.72, 0.94)
    })
  } else if (shape === "comet") {
    // A tail fin, a small one below, and the rocket's bell.
    blob(ctx, paint.trim, OUT, LINE * 1.5, () => {
      ctx.moveTo(-0.52, 0.38)
      ctx.lineTo(-1.42, 1.2)
      ctx.lineTo(-1.24, 0.34)
    })
    blob(ctx, "#8d93a6", OUT, LINE * 1.4, () => {
      ctx.moveTo(-1.16, -0.08)
      ctx.lineTo(-1.56, -0.24)
      ctx.lineTo(-1.56, 0.48)
      ctx.lineTo(-1.16, 0.32)
    })
  } else if (shape === "mammoth") {
    for (const x of [-0.46, -0.08, 0.3]) blob(ctx, "#fff6b0", OUT, LINE * 1.2, () => circle(ctx, x, 1.52, 0.1))
  }
}

function drawDecal(ctx: CanvasRenderingContext2D, decal: string, x: number, y: number, paint: Paint): void {
  ctx.save()
  ctx.translate(x, y)
  blob(ctx, "#ffffff", OUT, LINE * 1.1, () => circle(ctx, 0, 0, 0.17))
  ctx.fillStyle = paint.shade
  ctx.beginPath()
  if (decal === "bolt") {
    ctx.moveTo(0.04, 0.13)
    ctx.lineTo(-0.08, -0.01)
    ctx.lineTo(0.0, -0.01)
    ctx.lineTo(-0.04, -0.13)
    ctx.lineTo(0.09, 0.03)
    ctx.lineTo(0.01, 0.03)
    ctx.closePath()
  } else if (decal === "star") {
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 === 0 ? 0.13 : 0.055
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.closePath()
  } else if (decal === "heart") {
    ctx.moveTo(0, -0.1)
    ctx.bezierCurveTo(-0.16, 0.0, -0.1, 0.13, 0, 0.06)
    ctx.bezierCurveTo(0.1, 0.13, 0.16, 0.0, 0, -0.1)
  } else if (decal === "number") {
    ctx.moveTo(-0.07, 0.1)
    ctx.lineTo(0.08, 0.1)
    ctx.lineTo(-0.01, -0.11)
    ctx.lineTo(-0.06, -0.11)
    ctx.lineTo(0.02, 0.06)
    ctx.lineTo(-0.07, 0.06)
    ctx.closePath()
  } else if (decal === "paw") {
    circle(ctx, 0, -0.03, 0.065)
    for (const [px, py] of [
      [-0.08, 0.06],
      [-0.025, 0.1],
      [0.025, 0.1],
      [0.08, 0.06],
    ] as const) {
      ctx.moveTo(px + 0.028, py)
      ctx.arc(px, py, 0.028, 0, Math.PI * 2)
    }
  }
  ctx.fill()
  ctx.restore()
}

// ─── Drivers ─────────────────────────────────────────────────────────────────
//
// Six animals, each a size, a shape and a face of its own, looking the way
// they drive. How each one moves in the seat is `headAt`.

/** Calm on the road, wide-eyed on the way down, glad of a landing, shaken by a crash. */
export type Mood = "calm" | "wide" | "glad" | "shaken"

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, mood: Mood): void {
  ctx.strokeStyle = OUT
  ctx.lineWidth = r * 0.55
  if (mood === "glad") {
    ctx.beginPath()
    ctx.arc(x, y - r * 0.4, r * 0.9, Math.PI * 0.12, Math.PI * 0.88)
    ctx.stroke()
    return
  }
  if (mood === "shaken") {
    ctx.beginPath()
    for (const s of [-1, 1]) {
      ctx.moveTo(x - r * 0.7, y - s * r * 0.7)
      ctx.lineTo(x + r * 0.7, y + s * r * 0.7)
    }
    ctx.stroke()
    return
  }
  const big = mood === "wide" ? 1.25 : 1
  blob(ctx, "#ffffff", OUT, LINE * 0.7, () => circle(ctx, x, y, r * big))
  ctx.fillStyle = OUT
  ctx.beginPath()
  circle(ctx, x + r * 0.3, y - (mood === "wide" ? r * 0.35 : 0), r * 0.55)
  ctx.fill()
}

/** A mouth from (x, y) back and up to the cheek; open when wide-eyed. */
function mouth(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, mood: Mood): void {
  if (mood === "wide") {
    blob(ctx, "#8c2f3f", OUT, LINE * 0.7, () => ctx.ellipse(x - w * 0.4, y - 0.02, w * 0.34, w * 0.42, 0, 0, Math.PI * 2))
    return
  }
  ctx.strokeStyle = OUT
  ctx.lineWidth = 0.045
  ctx.beginPath()
  ctx.moveTo(x, y)
  if (mood === "shaken") {
    for (let k = 1; k <= 4; k++) ctx.lineTo(x - (w * k) / 4, y + (k % 2 === 0 ? 0 : 0.05))
  } else ctx.quadraticCurveTo(x - w * 0.5, y - (mood === "glad" ? 0.16 : 0.08), x - w, y + 0.03)
  ctx.stroke()
}

function drawHead(ctx: CanvasRenderingContext2D, shape: Vehicle["look"]["shape"], paint: Paint, mood: Mood): void {
  switch (shape) {
    case "scout": {
      // Pip, a fox: tall ears, a long nose, and a scarf in the wind.
      blob(ctx, paint.trim, OUT, LINE * 1.2, () => {
        ctx.moveTo(0.04, -0.2)
        ctx.lineTo(-0.62, -0.06)
        ctx.lineTo(-0.5, -0.18)
        ctx.lineTo(-0.6, -0.32)
        ctx.lineTo(0.04, -0.32)
      })
      for (const x of [-0.24, 0.04]) {
        blob(ctx, "#f58a2e", OUT, LINE * 1.4, () => {
          ctx.moveTo(x - 0.1, 0.14)
          ctx.lineTo(x - 0.06, 0.6)
          ctx.lineTo(x + 0.17, 0.2)
        })
      }
      blob(ctx, "#ff9a3c", OUT, LINE * 1.6, () => {
        ctx.moveTo(-0.28, 0.1)
        ctx.quadraticCurveTo(-0.2, 0.32, 0.08, 0.28)
        ctx.quadraticCurveTo(0.24, 0.22, 0.52, -0.02)
        ctx.quadraticCurveTo(0.3, -0.24, 0, -0.27)
        ctx.quadraticCurveTo(-0.3, -0.2, -0.28, 0.1)
      })
      blob(ctx, "#fff4e2", "#fff4e2", 0.001, () => {
        ctx.moveTo(0.46, -0.05)
        ctx.quadraticCurveTo(0.26, -0.2, 0, -0.22)
        ctx.quadraticCurveTo(-0.02, -0.08, 0.2, -0.04)
      })
      blob(ctx, OUT, OUT, 0.001, () => circle(ctx, 0.5, -0.01, 0.065))
      eye(ctx, 0.12, 0.1, 0.085, mood)
      mouth(ctx, 0.4, -0.1, 0.24, mood)
      return
    }
    case "hopper": {
      // Boing, a frog: wide and flat, with eyes on top.
      blob(ctx, "#7ed957", OUT, LINE * 1.6, () => ctx.ellipse(0.02, -0.02, 0.47, 0.29, 0, 0, Math.PI * 2))
      blob(ctx, "#d9f7b8", "#d9f7b8", 0.001, () => ctx.ellipse(0.1, -0.15, 0.32, 0.12, 0, 0, Math.PI * 2))
      for (const x of [-0.18, 0.22]) {
        blob(ctx, "#7ed957", OUT, LINE * 1.4, () => circle(ctx, x, 0.3, 0.17))
        eye(ctx, x + 0.02, 0.32, 0.1, mood)
      }
      mouth(ctx, 0.44, -0.04, 0.6, mood)
      return
    }
    case "boulder": {
      // Bruno, a bear: big, round and brown, under a small cap.
      for (const x of [-0.32, 0.18]) {
        blob(ctx, "#8a5a3c", OUT, LINE * 1.5, () => circle(ctx, x, 0.4, 0.15))
        blob(ctx, "#c79a72", "#c79a72", 0.001, () => circle(ctx, x, 0.4, 0.07))
      }
      blob(ctx, "#8a5a3c", OUT, LINE * 1.7, () => circle(ctx, -0.02, 0.06, 0.45))
      blob(ctx, "#d9b48c", OUT, LINE * 1.1, () => ctx.ellipse(0.29, -0.1, 0.22, 0.17, 0, 0, Math.PI * 2))
      blob(ctx, OUT, OUT, 0.001, () => ctx.ellipse(0.42, 0, 0.085, 0.06, 0, 0, Math.PI * 2))
      eye(ctx, 0.12, 0.16, 0.075, mood)
      mouth(ctx, 0.42, -0.14, 0.2, mood)
      return
    }
    case "zip": {
      // Kit, a hawk: small, sharp and swept back.
      for (const [dy, k] of [[0.02, 1], [0.14, 0.84], [-0.1, 0.8]] as const) {
        blob(ctx, dy === 0.02 ? "#ff5a7a" : "#ff8aa0", OUT, LINE * 1.3, () => {
          ctx.moveTo(-0.08, 0.1 + dy)
          ctx.quadraticCurveTo(-0.4 * k, 0.32 + dy, -0.86 * k, 0.26 + dy)
          ctx.quadraticCurveTo(-0.5 * k, 0.1 + dy, -0.12, -0.08 + dy)
        })
      }
      blob(ctx, "#3f7bd9", OUT, LINE * 1.5, () => ctx.ellipse(0, 0.02, 0.27, 0.24, 0, 0, Math.PI * 2))
      blob(ctx, "#ffcf3f", OUT, LINE * 1.3, () => {
        ctx.moveTo(0.2, 0.14)
        ctx.quadraticCurveTo(0.5, 0.1, 0.52, -0.14)
        ctx.quadraticCurveTo(0.36, -0.06, 0.18, -0.08)
      })
      eye(ctx, 0.1, 0.09, 0.085, mood)
      if (mood !== "glad" && mood !== "shaken") {
        ctx.strokeStyle = OUT
        ctx.lineWidth = 0.055
        ctx.beginPath()
        ctx.moveTo(-0.02, 0.22)
        ctx.lineTo(0.22, 0.14)
        ctx.stroke()
      }
      return
    }
    case "mammoth": {
      // Moss, a mammoth: a woolly dome, a trunk, a tusk.
      const up = mood === "glad" || mood === "wide"
      ctx.lineCap = "round"
      for (const [width, color] of [[0.25, OUT], [0.17, "#a96d36"]] as const) {
        ctx.lineWidth = width
        ctx.strokeStyle = color
        ctx.beginPath()
        ctx.moveTo(0.3, 0)
        if (up) ctx.bezierCurveTo(0.62, -0.16, 0.86, 0.1, 0.78, 0.4)
        else ctx.bezierCurveTo(0.6, 0.02, 0.62, -0.3, 0.8, -0.34)
        ctx.stroke()
      }
      blob(ctx, "#a96d36", OUT, LINE * 1.7, () => {
        ctx.moveTo(-0.44, -0.24)
        ctx.quadraticCurveTo(-0.52, 0.34, -0.12, 0.5)
        ctx.lineTo(-0.06, 0.64)
        ctx.lineTo(0.04, 0.5)
        ctx.lineTo(0.14, 0.6)
        ctx.lineTo(0.2, 0.46)
        ctx.quadraticCurveTo(0.48, 0.3, 0.42, -0.1)
        ctx.quadraticCurveTo(0.2, -0.32, -0.44, -0.24)
      })
      blob(ctx, "#8a5526", OUT, LINE * 1.2, () => ctx.ellipse(-0.24, 0.02, 0.17, 0.25, 0.2, 0, Math.PI * 2))
      blob(ctx, "#fff7e6", OUT, LINE * 1.1, () => {
        ctx.moveTo(0.18, -0.14)
        ctx.quadraticCurveTo(0.42, -0.36, 0.6, -0.1)
        ctx.quadraticCurveTo(0.4, -0.2, 0.3, -0.04)
      })
      eye(ctx, 0.17, 0.16, 0.075, mood)
      return
    }
    case "comet": {
      // Nova, from the moon: one great eye, under glass.
      ctx.strokeStyle = OUT
      ctx.lineWidth = LINE * 1.4
      for (const [x, y] of [[-0.24, 0.62], [0.12, 0.7]] as const) {
        ctx.beginPath()
        ctx.moveTo(x * 0.5, 0.2)
        ctx.lineTo(x, y)
        ctx.stroke()
        blob(ctx, "#ffd23f", OUT, LINE * 1.1, () => circle(ctx, x, y, 0.075))
      }
      blob(ctx, "#5cf2d0", OUT, LINE * 1.5, () => {
        ctx.moveTo(-0.3, 0.06)
        ctx.quadraticCurveTo(-0.28, 0.42, 0.02, 0.42)
        ctx.quadraticCurveTo(0.34, 0.42, 0.33, 0.06)
        ctx.quadraticCurveTo(0.2, -0.28, 0, -0.28)
        ctx.quadraticCurveTo(-0.22, -0.26, -0.3, 0.06)
      })
      eye(ctx, 0.08, 0.13, 0.15, mood)
      mouth(ctx, 0.2, -0.12, 0.18, mood)
      ctx.fillStyle = "rgba(190, 235, 255, 0.28)"
      ctx.strokeStyle = OUT
      ctx.lineWidth = LINE
      ctx.beginPath()
      ctx.arc(0, 0.02, 0.52, -0.55, Math.PI + 0.55)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)"
      ctx.lineWidth = 0.05
      ctx.beginPath()
      ctx.arc(0, 0.02, 0.41, Math.PI * 0.62, Math.PI * 0.86)
      ctx.stroke()
      return
    }
  }
}

/**
 * Where each driver holds their head: metres from the seat, and a tilt. Pip
 * leans in; Boing leaves the seat; Bruno hardly stirs, and nods; Kit pecks at
 * the road; Moss sways; Nova floats, and turns right over when glad.
 */
export function headAt(shape: Vehicle["look"]["shape"], mood: Mood, age: number, turn: number, calm: boolean): { x: number; y: number; tilt: number } {
  const beat = calm ? 0 : 1
  const glad = mood === "glad" ? beat : 0
  const air = mood === "wide" ? 1 : 0
  const follow = Math.max(-0.35, Math.min(0.35, turn * 0.05))
  switch (shape) {
    case "scout":
      return { x: 0.04, y: 0.04 + glad * Math.abs(Math.sin(age * 13)) * 0.1, tilt: -0.08 + follow + glad * Math.sin(age * 13) * 0.12 }
    case "hopper":
      return { x: 0, y: 0.46 + air * 0.2 + glad * Math.abs(Math.sin(age * 8)) * 0.34, tilt: follow * 0.6 }
    case "boulder":
      return { x: -0.02, y: 0.02, tilt: follow * 0.25 - glad * Math.max(0, Math.sin(age * 6)) * 0.22 }
    case "zip":
      return { x: 0.02 + glad * Math.max(0, Math.sin(age * 17)) * 0.16, y: -0.04, tilt: -0.14 + follow * 1.3 }
    case "mammoth":
      return { x: beat * Math.sin(age * 2.2) * 0.04, y: 0.1, tilt: beat * Math.sin(age * 2.2) * 0.06 + follow * 0.4 + glad * 0.16 }
    case "comet":
      return { x: 0, y: 0.08 + beat * Math.sin(age * 3.1) * 0.05, tilt: glad * ((age * 7) % (Math.PI * 2)) + follow * 0.5 }
  }
}

function drawWheel(ctx: CanvasRenderingContext2D, r: number, set: WheelSet): void {
  // Knobbly tyre.
  ctx.beginPath()
  const knobs = 12
  for (let i = 0; i < knobs * 2; i++) {
    const a = (i * Math.PI) / knobs
    const rr = i % 2 === 0 ? r : r * 0.9
    const a2 = a + Math.PI / knobs / 2
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    ctx.lineTo(Math.cos(a2) * rr, Math.sin(a2) * rr)
  }
  ctx.closePath()
  ctx.lineWidth = LINE * 1.6
  ctx.strokeStyle = OUT
  ctx.stroke()
  ctx.fillStyle = set.tyre
  ctx.fill()
  // Sidewall.
  ctx.beginPath()
  circle(ctx, 0, 0, r * 0.74)
  ctx.lineWidth = r * 0.07
  ctx.strokeStyle = "rgba(255,255,255,0.12)"
  ctx.stroke()
  // Hub.
  const hub = r * 0.52
  const grad = ctx.createRadialGradient(-hub * 0.3, hub * 0.3, hub * 0.1, 0, 0, hub)
  grad.addColorStop(0, "#ffffff")
  grad.addColorStop(0.25, set.hub)
  grad.addColorStop(1, set.hub)
  blob(ctx, grad, OUT, LINE * 1.3, () => circle(ctx, 0, 0, hub))
  ctx.fillStyle = OUT
  ctx.strokeStyle = OUT
  if (set.style === "star") {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 === 0 ? hub * 0.82 : hub * 0.36
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.lineWidth = LINE * 0.8
    ctx.stroke()
    ctx.fillStyle = "#ffd23f"
    ctx.fill()
  } else if (set.style === "daisy") {
    ctx.fillStyle = "#ffffff"
    for (let i = 0; i < set.spokes; i++) {
      const a = (i * Math.PI * 2) / set.spokes
      ctx.beginPath()
      ctx.ellipse(Math.cos(a) * hub * 0.5, Math.sin(a) * hub * 0.5, hub * 0.32, hub * 0.16, a, 0, Math.PI * 2)
      ctx.lineWidth = LINE * 0.6
      ctx.stroke()
      ctx.fill()
    }
    ctx.fillStyle = "#ffd23f"
    ctx.beginPath()
    circle(ctx, 0, 0, hub * 0.28)
    ctx.fill()
    ctx.stroke()
  } else {
    ctx.lineWidth = hub * (set.style === "gold" ? 0.16 : 0.2)
    for (let i = 0; i < set.spokes; i++) {
      const a = (i * Math.PI * 2) / set.spokes
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * hub * 0.25, Math.sin(a) * hub * 0.25)
      ctx.lineTo(Math.cos(a) * hub * 0.82, Math.sin(a) * hub * 0.82)
      ctx.stroke()
    }
    ctx.beginPath()
    circle(ctx, 0, 0, hub * 0.26)
    ctx.fill()
    if (set.style === "gold") {
      ctx.fillStyle = "rgba(255,255,255,0.7)"
      ctx.beginPath()
      circle(ctx, -hub * 0.35, hub * 0.4, hub * 0.12)
      ctx.fill()
    }
  }
}

// ─── Props ───────────────────────────────────────────────────────────────────

function drawProp(ctx: CanvasRenderingContext2D, look: Look, p: Palette, kind: PropKind, variant: number): void {
  const out = p.outline
  if (kind === "sign") {
    ctx.fillStyle = "#6b4a2b"
    ctx.lineWidth = LINE
    ctx.strokeStyle = out
    ctx.beginPath()
    ctx.roundRect(-0.07, 0, 0.14, 1.3, 0.04)
    ctx.stroke()
    ctx.fill()
    blob(ctx, "#ffcf3f", out, LINE * 1.4, () => {
      ctx.moveTo(0, 1.95)
      ctx.lineTo(0.5, 1.45)
      ctx.lineTo(0, 0.95)
      ctx.lineTo(-0.5, 1.45)
    })
    ctx.fillStyle = out
    ctx.beginPath()
    ctx.moveTo(-0.22, 1.38)
    ctx.lineTo(0.05, 1.38)
    ctx.lineTo(0.05, 1.27)
    ctx.lineTo(0.26, 1.45)
    ctx.lineTo(0.05, 1.63)
    ctx.lineTo(0.05, 1.52)
    ctx.lineTo(-0.22, 1.52)
    ctx.closePath()
    ctx.fill()
    return
  }
  if (look === "canyon") {
    if (kind === "tall") {
      // A saguaro with one or two arms.
      const arm = (x: number, y: number, dir: number, h: number) => {
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + dir * 0.42, y)
        ctx.lineTo(x + dir * 0.42, y + h)
        ctx.lineWidth = 0.42
        ctx.strokeStyle = out
        ctx.stroke()
        ctx.lineWidth = 0.26
        ctx.strokeStyle = p.plant
        ctx.stroke()
      }
      arm(0, 1.0, -1, 0.7)
      if (variant % 2 === 0) arm(0, 1.4, 1, 0.55)
      blob(ctx, p.plant, out, LINE * 1.6, () => {
        ctx.roundRect(-0.24, -0.1, 0.48, 2.5, 0.24)
      })
      ctx.strokeStyle = p.plantDark
      ctx.lineWidth = 0.05
      for (const x of [-0.08, 0.08]) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, 2.2)
        ctx.stroke()
      }
    } else if (kind === "small") {
      blob(ctx, p.plant, out, LINE * 1.4, () => {
        ctx.ellipse(0, 0.32, 0.34, 0.38, 0, 0, Math.PI * 2)
      })
      blob(ctx, "#ff6f91", out, LINE, () => circle(ctx, 0, 0.74, 0.1))
    } else if (kind === "rock") {
      blob(ctx, p.rock, out, LINE * 1.5, () => {
        ctx.moveTo(-0.7, -0.05)
        ctx.lineTo(-0.55, 0.45)
        ctx.lineTo(-0.1, 0.62)
        ctx.lineTo(0.45, 0.5)
        ctx.lineTo(0.7, -0.05)
      })
      ctx.fillStyle = p.rockDark
      ctx.beginPath()
      ctx.moveTo(0.1, -0.05)
      ctx.lineTo(0.45, 0.5)
      ctx.lineTo(0.7, -0.05)
      ctx.closePath()
      ctx.fill()
    } else {
      // A cow skull would be grim; a bleached wagon wheel half buried instead.
      ctx.lineWidth = 0.1
      ctx.strokeStyle = out
      ctx.beginPath()
      ctx.arc(0, 0.1, 0.55, 0, Math.PI)
      ctx.stroke()
      ctx.strokeStyle = "#e8d3b0"
      ctx.lineWidth = 0.06
      ctx.stroke()
      for (let i = 1; i < 6; i++) {
        const a = (i * Math.PI) / 6
        ctx.beginPath()
        ctx.moveTo(0, 0.1)
        ctx.lineTo(Math.cos(a) * 0.55, 0.1 + Math.sin(a) * 0.55)
        ctx.stroke()
      }
    }
  } else if (look === "frost") {
    if (kind === "tall") {
      const tiers = 3 + (variant % 2)
      ctx.fillStyle = "#6b4a2b"
      ctx.fillRect(-0.1, -0.1, 0.2, 0.5)
      for (let i = 0; i < tiers; i++) {
        const y = 0.3 + i * 0.62
        const w = 0.95 - i * 0.18
        blob(ctx, p.plant, out, LINE * 1.4, () => {
          ctx.moveTo(-w, y)
          ctx.lineTo(0, y + 1.0)
          ctx.lineTo(w, y)
        })
        blob(ctx, "#ffffff", out, LINE * 0.8, () => {
          ctx.moveTo(-w * 0.35, y + 0.62)
          ctx.lineTo(0, y + 1.0)
          ctx.lineTo(w * 0.35, y + 0.62)
          ctx.quadraticCurveTo(0, y + 0.72, -w * 0.35, y + 0.62)
        })
      }
    } else if (kind === "small") {
      // A snowman with a scarf.
      blob(ctx, "#ffffff", out, LINE * 1.4, () => circle(ctx, 0, 0.38, 0.4))
      blob(ctx, "#ffffff", out, LINE * 1.4, () => circle(ctx, 0, 0.98, 0.28))
      ctx.fillStyle = p.accent
      ctx.fillRect(-0.22, 0.72, 0.44, 0.09)
      ctx.fillRect(0.1, 0.5, 0.09, 0.25)
      ctx.fillStyle = out
      for (const [x, y] of [
        [-0.09, 1.04],
        [0.09, 1.04],
        [0, 0.45],
        [0, 0.28],
      ] as const) {
        ctx.beginPath()
        circle(ctx, x, y, 0.035)
        ctx.fill()
      }
      ctx.fillStyle = "#ff9a3c"
      ctx.beginPath()
      ctx.moveTo(0.02, 0.98)
      ctx.lineTo(0.3, 0.94)
      ctx.lineTo(0.02, 0.92)
      ctx.fill()
    } else if (kind === "rock") {
      blob(ctx, p.rock, out, LINE * 1.5, () => {
        ctx.moveTo(-0.65, -0.05)
        ctx.quadraticCurveTo(-0.6, 0.55, 0, 0.6)
        ctx.quadraticCurveTo(0.6, 0.55, 0.65, -0.05)
      })
      blob(ctx, "#ffffff", out, LINE, () => {
        ctx.moveTo(-0.5, 0.38)
        ctx.quadraticCurveTo(0, 0.75, 0.5, 0.38)
        ctx.quadraticCurveTo(0, 0.5, -0.5, 0.38)
      })
    } else {
      blob(ctx, p.ice, out, LINE * 1.2, () => {
        ctx.moveTo(-0.3, 0)
        ctx.lineTo(-0.2, 0.9)
        ctx.lineTo(0, 1.2)
        ctx.lineTo(0.12, 0.7)
        ctx.lineTo(0.35, 0.95)
        ctx.lineTo(0.4, 0)
      })
    }
  } else {
    if (kind === "tall") {
      // An antenna mast with a dish.
      ctx.lineWidth = 0.14
      ctx.strokeStyle = out
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, 2.1)
      ctx.stroke()
      ctx.lineWidth = 0.07
      ctx.strokeStyle = "#c8c2ea"
      ctx.stroke()
      blob(ctx, "#ece8ff", out, LINE * 1.3, () => {
        ctx.ellipse(0.1, 2.15, 0.55, 0.22, -0.5, Math.PI * 0.05, Math.PI * 1.05)
      })
      blob(ctx, p.accent, out, LINE, () => circle(ctx, 0, 2.62, 0.09))
    } else if (kind === "small") {
      for (const [x, h, a] of [
        [-0.2, 0.8, 0.3],
        [0.1, 1.1, -0.1],
        [0.32, 0.6, -0.4],
      ] as const) {
        ctx.save()
        ctx.translate(x, 0)
        ctx.rotate(a)
        blob(ctx, p.plant, out, LINE * 1.1, () => {
          ctx.moveTo(-0.12, 0)
          ctx.lineTo(-0.1, h * 0.8)
          ctx.lineTo(0, h)
          ctx.lineTo(0.1, h * 0.8)
          ctx.lineTo(0.12, 0)
        })
        ctx.restore()
      }
    } else if (kind === "rock") {
      blob(ctx, p.rock, out, LINE * 1.5, () => {
        ctx.ellipse(0, 0.12, 0.7, 0.38, 0, 0, Math.PI * 2)
      })
      ctx.fillStyle = p.rockDark
      ctx.beginPath()
      ctx.ellipse(-0.18, 0.22, 0.2, 0.08, 0, 0, Math.PI * 2)
      ctx.ellipse(0.28, 0.1, 0.12, 0.05, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      // A tiny flag left by someone small.
      ctx.lineWidth = 0.06
      ctx.strokeStyle = out
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, 1.4)
      ctx.stroke()
      blob(ctx, p.accent, out, LINE, () => {
        ctx.moveTo(0, 1.4)
        ctx.lineTo(0.6, 1.25)
        ctx.lineTo(0, 1.05)
      })
    }
  }
}

// ─── Pickups and track pieces ────────────────────────────────────────────────

function drawPickup(ctx: CanvasRenderingContext2D, kind: PickupKind, p: Palette): void {
  const out = p.outline
  switch (kind) {
    case "spring": {
      // Coil under a plate; the renderer squashes it.
      ctx.lineWidth = 0.16
      ctx.strokeStyle = out
      const coil = () => {
        ctx.beginPath()
        ctx.moveTo(-0.6, 0)
        for (let i = 0; i < 4; i++) {
          ctx.lineTo(0.6, 0.08 + i * 0.12)
          ctx.lineTo(-0.6, 0.14 + i * 0.12)
        }
        ctx.stroke()
      }
      coil()
      ctx.lineWidth = 0.08
      ctx.strokeStyle = "#c9ced9"
      coil()
      blob(ctx, "#ff4f5e", out, LINE * 1.4, () => {
        ctx.roundRect(-1.15, 0.5, 2.3, 0.24, 0.1)
      })
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(-0.9, 0.6, 1.8, 0.06)
      return
    }
    case "flag": {
      // The finish: a checkered banner on two posts.
      for (const x of [-0.12, 3.6]) {
        blob(ctx, "#f4f4f8", out, LINE * 1.3, () => {
          ctx.roundRect(x, 0, 0.24, 4.4, 0.08)
        })
      }
      blob(ctx, "#ffffff", out, LINE * 1.5, () => {
        ctx.roundRect(-0.1, 3.4, 3.92, 1.0, 0.1)
      })
      ctx.fillStyle = "#23202e"
      for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 3; j++) {
          if ((i + j) % 2 === 0) ctx.fillRect(0.0 + i * 0.31, 3.47 + j * 0.29, 0.31, 0.29)
        }
      }
      blob(ctx, "#ffcf3f", out, LINE * 1.2, () => circle(ctx, 0.0, 4.55, 0.16))
      blob(ctx, "#ffcf3f", out, LINE * 1.2, () => circle(ctx, 3.72, 4.55, 0.16))
      return
    }
    case "checkpoint":
    case "checkpoint-on": {
      blob(ctx, "#e8e6f0", out, LINE * 1.2, () => {
        ctx.roundRect(-0.07, 0, 0.14, 2.4, 0.05)
      })
      const on = kind === "checkpoint-on"
      blob(ctx, on ? "#5ee87a" : "#b9b6c6", out, LINE * 1.2, () => {
        ctx.moveTo(0.07, 2.35)
        ctx.quadraticCurveTo(0.6, 2.25, 1.05, 2.1)
        ctx.lineTo(0.07, 1.65)
      })
      if (on) {
        ctx.fillStyle = "#ffffff"
        ctx.beginPath()
        circle(ctx, 0.42, 2.03, 0.1)
        ctx.fill()
      }
      return
    }
    case "plank": {
      blob(ctx, "#b77b45", out, LINE * 1.2, () => {
        ctx.roundRect(0, -0.3, 1, 0.3, 0.06)
      })
      ctx.strokeStyle = "#8a5730"
      ctx.lineWidth = 0.035
      ctx.beginPath()
      ctx.moveTo(0.08, -0.12)
      ctx.lineTo(0.55, -0.1)
      ctx.moveTo(0.6, -0.2)
      ctx.lineTo(0.92, -0.19)
      ctx.stroke()
      ctx.fillStyle = "#4a4458"
      for (const x of [0.12, 0.88]) {
        ctx.beginPath()
        circle(ctx, x, -0.15, 0.04)
        ctx.fill()
      }
      return
    }
    case "seesaw": {
      blob(ctx, "#c98a4b", out, LINE * 1.4, () => {
        ctx.roundRect(-1, -0.16, 2, 0.32, 0.08)
      })
      ctx.fillStyle = "#a96d36"
      ctx.fillRect(-0.98, -0.04, 1.96, 0.06)
      return
    }
    case "fulcrum": {
      blob(ctx, "#7b809b", out, LINE * 1.5, () => {
        ctx.moveTo(-0.75, -1.2)
        ctx.lineTo(0, 0)
        ctx.lineTo(0.75, -1.2)
      })
      blob(ctx, "#ffcf3f", out, LINE * 1.2, () => circle(ctx, 0, 0, 0.18))
      return
    }
  }
}

// ─── The procedural atlas ────────────────────────────────────────────────────

export class ProceduralArt implements Art {
  private readonly cache = new Map<string, Sprite>()

  private memo(key: string, make: () => Sprite): Sprite {
    let sprite = this.cache.get(key)
    if (!sprite) {
      sprite = make()
      this.cache.set(key, sprite)
    }
    return sprite
  }

  body(vehicle: Vehicle, paint: Paint, decal: string): Sprite {
    const shape = vehicle.look.shape
    return this.memo(`body:${shape}:${paint.id}:${decal}`, () =>
      bake(-1.9, -0.5, 1.95, 1.8, (ctx) => {
        drawCage(ctx, shape, paint.trim)
        drawTub(ctx, shape, paint, decal)
      }),
    )
  }

  head(vehicle: Vehicle, paint: Paint, mood: Mood): Sprite {
    // Only the fox wears the paint's colour.
    const coat = vehicle.look.shape === "scout" ? paint.id : ""
    return this.memo(`head:${vehicle.look.shape}:${coat}:${mood}`, () => bake(-1.0, -0.6, 1.0, 0.95, (ctx) => drawHead(ctx, vehicle.look.shape, paint, mood)))
  }

  wheel(vehicle: Vehicle, index: 0 | 1, wheels: WheelSet): Sprite {
    const r = vehicle.wheelRadius[index]
    return this.memo(`wheel:${r}:${wheels.id}`, () => bake(-r - 0.05, -r - 0.05, r + 0.05, r + 0.05, (ctx) => drawWheel(ctx, r, wheels)))
  }

  prop(look: Look, palette: Palette, kind: PropKind, variant: number): Sprite {
    return this.memo(`prop:${look}:${palette.ground}:${kind}:${variant % 2}`, () =>
      bake(-1.3, -0.3, 1.3, 3.0, (ctx) => drawProp(ctx, look, palette, kind, variant), 70),
    )
  }

  pickup(kind: PickupKind, palette: Palette): Sprite {
    return this.memo(`pickup:${kind}:${palette.outline}`, () => {
      const bounds: Record<PickupKind, [number, number, number, number]> = {
        spring: [-1.25, -0.1, 1.25, 0.85],
        flag: [-0.3, -0.1, 4.0, 4.8],
        checkpoint: [-0.2, -0.1, 1.2, 2.5],
        "checkpoint-on": [-0.2, -0.1, 1.2, 2.5],
        plank: [-0.05, -0.35, 1.05, 0.05],
        seesaw: [-1.05, -0.2, 1.05, 0.2],
        fulcrum: [-0.85, -1.3, 0.85, 0.25],
      }
      const [x0, y0, x1, y1] = bounds[kind]
      return bake(x0, y0, x1, y1, (ctx) => drawPickup(ctx, kind, palette), 80)
    })
  }
}

/** Draw a sprite at world (x, y) turned by (c, s), in a context whose transform is world metres with y up. */
export function drawSprite(ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number, c = 1, s = 0, scaleX = 1, scaleY = 1): void {
  ctx.save()
  ctx.transform(c, s, -s, c, x, y)
  ctx.scale(scaleX / sprite.ppm, -scaleY / sprite.ppm)
  ctx.drawImage(sprite.image, sprite.sx, sprite.sy, sprite.sw, sprite.sh, -sprite.ax, -sprite.ay, sprite.sw, sprite.sh)
  ctx.restore()
}
